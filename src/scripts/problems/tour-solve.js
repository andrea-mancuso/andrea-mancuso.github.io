// The covering tour problem with better roads, solved exactly for the villages of the example (no drawing here: scripts/solve-tour.mjs uses it too).
//   roads: [a, b, km, minutes]. Village 0 is the start. Every village must be on the tour, or within REACH minutes by road from a village of the tour.
//   An improved road takes half the time. The tour is as long as the roads it follows, in km.
export const REACH = 15, FASTER = 0.5;
/** Shortest ways between all villages: d[i][j], and next[i][j], the first village to go to. */
export function ways(n, roads, w) { const d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity))), next = d.map((r) => r.map(() => -1)); roads.forEach((r, k) => { const [a, b] = r, c = w(r, k); if (c < d[a][b]) { d[a][b] = d[b][a] = c; next[a][b] = b; next[b][a] = a; } }); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j] - 1e-9) { d[i][j] = d[i][k] + d[k][j]; next[i][j] = next[i][k]; } return { d, next }; }
/** The shortest tour through every possible set of villages (Held-Karp). A set is a number, one bit for each village after the first. */
export function tours(n, d) {
  const m = n - 1, N = 1 << m, B = new Float32Array(N * m).fill(Infinity), P = new Int8Array(N * m), len = new Float32Array(N).fill(Infinity), end = new Int8Array(N); len[0] = 0; for (let j = 0; j < m; j++) { B[(1 << j) * m + j] = d[0][j + 1]; P[(1 << j) * m + j] = -1; }
  for (let s = 1; s < N; s++) for (let j = 0; j < m; j++) { const b = B[s * m + j]; if (b === Infinity) continue; if (b + d[j + 1][0] < len[s]) { len[s] = b + d[j + 1][0]; end[s] = j; } for (let k = 0; k < m; k++) if (!(s >> k & 1)) { const t = (s | 1 << k) * m + k, c = b + d[j + 1][k + 1]; if (c < B[t]) { B[t] = c; P[t] = j; } } }
  const order = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => len[a] - len[b]);
  return { len, order, tour(s) { const o = []; let j = end[s]; while (s) { o.push(j + 1); const p = P[s * m + j]; s &= ~(1 << j); j = p; } return [0, ...o.reverse()]; } };
}
/** The shortest tour that covers everybody when the roads in `better` are improved, or null if it is not shorter than `less`. */
export function cover(n, roads, T, better, less = Infinity) {
  const { d } = ways(n, roads, (r, k) => r[3] * (better.includes(k) ? FASTER : 1)), need = []; for (let i = 1; i < n; i++) { if (d[i][0] <= REACH) continue; let m = 0; for (let j = 1; j < n; j++) if (d[i][j] <= REACH) m |= 1 << (j - 1); need.push(m); }
  need.sort((a, b) => a - b); for (const s of T.order) { if (T.len[s] >= less - 1e-4) return null; let ok = true; for (const m of need) if (!(s & m)) { ok = false; break; } if (ok) return { s, km: T.len[s], tour: T.tour(s), better, by: d.map((r, i) => { if (!i || s >> (i - 1) & 1) return i; let b = 0; for (let j = 1; j < n; j++) if (s >> (j - 1) & 1 && r[j] < r[b]) b = j; return b; }), min: d.map((r, i) => r) }; }
  return null;
}
/** The best way to spend a budget of k improved roads: every choice is tried. */
export function best(n, roads, T, k) { let win = cover(n, roads, T, []); const go = (from, l) => { if (l.length === k) { const c = cover(n, roads, T, l, win.km); if (c) win = c; return; } for (let i = from; i < roads.length; i++) go(i + 1, [...l, i]); }; for (let q = 1; q <= k; q++) { const m = k; k = q; go(0, []); k = m; } return win; }
