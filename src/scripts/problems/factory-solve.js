// Which driverless vehicle does which trip, in which order, and when does it recharge? Exact, for a small factory (no drawing here).
//   Every vehicle starts at the chargers with a full battery. A trip is: drive empty to the pick-up, carry the pallet, put it down. Before a trip a vehicle may go
//   back to a charger; it leaves with a full battery, and the emptier it arrives, the longer it stays.
//   For each set of trips we find the shortest working day of one vehicle (dynamic programming, keeping every pair time-battery that is not worse than another),
//   then the best way to share the trips among the vehicles. If two of these plans never need the same charger together, the result is optimal for the whole problem.
export const FULL = 100, RESERVE = 20, EMPTY = 6, LOADED = 10.5, HAND = 0.5, FILL = 0.06, PLUG = 0.6; // % of battery per minute; minutes to load or unload; minutes for each % recharged, and to plug in
/** d[i][j]: minutes between stations (0: the chargers); trips: [from, to]. */
export function days(d, trips) {
  const n = trips.length, N = 1 << n, best = Array.from({ length: N }, () => Array.from({ length: n }, () => [])), job = trips.map(([a, b]) => ({ a, b, t: d[a][b] + 2 * HAND, e: d[a][b] * LOADED + 2 * HAND * EMPTY }));
  const add = (S, j, x) => { const l = best[S][j]; for (const y of l) if (y.t <= x.t + 1e-9 && y.e >= x.e - 1e-9) return; best[S][j] = l.filter((y) => !(x.t <= y.t && x.e >= y.e)); best[S][j].push(x); };
  const step = (S, at, x, j, from) => { const g = job[j], go = d[at][g.a], e = x.e - go * EMPTY - g.e, home = d[g.b][0] * EMPTY; if (e - home >= RESERVE) add(S | 1 << j, j, { t: x.t + go + g.t, e, from: x, j, charge: null });
    if (from) { const back = d[at][0], low = x.e - back * EMPTY, stay = PLUG + (FULL - low) * FILL, out = d[0][g.a], f = FULL - out * EMPTY - g.e; if (low >= RESERVE - 1e-9 && f - home >= RESERVE) add(S | 1 << j, j, { t: x.t + back + stay + out + g.t, e: f, from: x, j, charge: { start: x.t + back, stay, low } }); } };
  for (let j = 0; j < n; j++) step(0, 0, { t: 0, e: FULL }, j, false);
  for (let S = 1; S < N; S++) for (let i = 0; i < n; i++) for (const x of best[S][i]) for (let j = 0; j < n; j++) if (!(S >> j & 1)) step(S, trips[i][1], x, j, true);
  return best.map((r) => r.flat().reduce((a, b) => (!a || b.t < a.t ? b : a), null));
}
/** Shares all the trips among m vehicles so that the last one ends as early as possible. It returns the list of the days, one for each vehicle. */
export function share(day, m) {
  const N = day.length, F = [day.map((x, S) => (S ? x?.t ?? Infinity : 0))], C = [null]; for (let k = 1; k < m; k++) { const f = new Array(N).fill(Infinity), c = new Array(N).fill(0); f[0] = 0; for (let S = 1; S < N; S++) { const low = S & -S; for (let A = S; A; A = (A - 1) & S) { if (!(A & low)) continue; const v = Math.max(F[0][A], F[k - 1][S ^ A]); if (v < f[S] - 1e-9) { f[S] = v; c[S] = A; } } } F.push(f); C.push(c); }
  const out = []; let S = N - 1; for (let k = m - 1; k > 0 && S; k--) { out.push(C[k][S]); S ^= C[k][S]; } if (S) out.push(S); return out.map((A) => day[A]).sort((a, b) => b.t - a.t);
}
/** The day of one vehicle as a list of things to do: { kind: 'empty' | 'load' | 'carry' | 'unload' | 'charge', from, to, a, b (minutes), e0, e1 (battery), j }. */
export function story(d, trips, x) {
  const seq = []; for (; x.from; x = x.from) seq.unshift(x); const l = []; let at = 0, t = 0, e = FULL; const put = (kind, to, dt, de, j) => { l.push({ kind, from: at, to, a: t, b: t + dt, e0: e, e1: e + de, j }); t += dt; e += de; at = to; };
  for (const s of seq) { const [a, b] = trips[s.j]; if (s.charge) { put('empty', 0, d[at][0], -d[at][0] * EMPTY); put('charge', 0, s.charge.stay, FULL - e); } if (at !== a) put('empty', a, d[at][a], -d[at][a] * EMPTY, s.j); put('load', a, HAND, -HAND * EMPTY, s.j); put('carry', b, d[a][b], -d[a][b] * LOADED, s.j); put('unload', b, HAND, -HAND * EMPTY, s.j); } return l;
}
