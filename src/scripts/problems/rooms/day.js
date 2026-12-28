// One simulated day in the operating rooms, minute by minute. No drawing: the page and the tests with Node use the same file.
// Everything is made up: the list of surgeries, how long they really take, the emergencies. The same seed always gives the same day.
//
// What the plan knows is the expected length of each surgery (cleaning of the room included). The real length is drawn when the
// surgery begins and nobody knows it: usually within 13% of the expected one and, once in almost every day, 38% longer. While the
// surgery goes on, the estimate of its end moves from the expected one to the real one, in proportion to the part already done (`estimate`).
// Every time an estimate has moved by STEP minutes, a surgery has ended or an emergency has arrived, the rest of the day is
// planned again (plan.js).
//
//   const D = makeDay(seed)           a new day; it still needs its first plan
//   accept(D, solve(problem(D)))      asks for a plan and puts it to work
//   minute(D)                         one minute passes; true if the day has to be planned again before the next one
//   call(D)                           an emergency arrives now; the day has to be planned again
import { WINDOW, CLOSE } from './plan.js';

export const ROOMS = 5, SURGERIES = 17;
const LEAST = 2180, MOST = 2320; // the minutes of all the surgeries of a day
const SPREAD = 0.13, STEP = 3, { max, min, round, floor, imul } = Math;
/** Random numbers from a seed (mulberry32). */
export const random = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = imul(a ^ (a >>> 15), 1 | a); t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function makeDay(seed) {
  const u = random(imul(seed, 7919) + 13); let list, sum;
  // about one surgery in seven is short, one in three of medium length, the others long: from 45 to 180 minutes; drawn again until the total is right (a few times)
  do { list = Array.from({ length: SURGERIES }, () => { const k = u(); return 5 * round((k < 0.15 ? 45 + 35 * u() : k < 0.45 ? 85 + 50 * u() : 135 + 45 * u()) / 5); }); sum = list.reduce((a, b) => a + b, 0); } while (sum < LEAST || sum > MOST);
  return { seed, u, now: 0, rooms: Array(ROOMS).fill(null), jobs: list.map((d) => ({ d, state: 'planned' })), plan: null, waiting: [], done: [], calls: [], movers: [], plans: 0 };
}

/** What one would say at minute t about the end of a surgery: at the beginning what was expected, at the end the truth. */
export const estimate = (j, t) => j.start + j.d + (j.real - j.d) * min(1, (t - j.start) / j.real);

/** A surgery begins in room r: only now its real length is drawn. */
function begin(D, r, j) {
  const z = Math.sqrt(-2 * Math.log(1 - D.u())) * Math.cos(6.283185 * D.u()); let k = Math.exp(SPREAD * max(-2.2, min(2.2, z)) - SPREAD * SPREAD / 2);
  if (!D.late && !j.call && D.now >= (D.plan[r].length ? 210 : 320) && j.d >= 80 && j.d <= 165) { D.late = j; k = 1.38; } // if possible, one with another surgery after it
  Object.assign(j, { state: 'on', room: r, start: D.now, due: D.now + j.d, end: D.now + j.d, real: max(30, round(j.d * k)) }); D.rooms[r] = j;
}
const enter = (D, r, e) => { begin(D, r, e); e.waited = D.now - e.at; };
/** The surgeries whose time has come begin. */
const go = (D) => D.plan.forEach((l, r) => { if (l.length && !D.rooms[r] && l[0].start <= D.now) begin(D, r, l.shift()); });

export function minute(D) {
  D.now++; let news = false;
  D.rooms.forEach((j, r) => {
    if (!j) return;
    if (D.now >= j.start + j.real) { j.state = 'done'; j.end = D.now; D.rooms[r] = null; D.done.push(j); news = true; if (D.waiting.length) enter(D, r, D.waiting.shift()); } // a waiting emergency comes first
    else if (Math.abs(estimate(j, D.now) - j.end) >= STEP) news = true;
  });
  if (!news) go(D); return news;
}

/** The minute when the room of surgery j should be free: now, if there is none. */
const until = (D, j) => (j ? max(D.now + 1, round(estimate(j, D.now))) : D.now), soonest = (f) => f.indexOf(min(...f));
/** Where an emergency arriving now would start, and when: in a free room (the one that is needed last), or in the first room that becomes free. */
export function door(D) {
  if (!D.waiting.length) { const next = D.rooms.map((j, r) => (j ? -1 : D.plan[r].length ? D.plan[r][0].start : 1e6)), r = next.indexOf(max(...next)); if (next[r] >= 0) return { room: r, start: D.now, wait: 0 }; }
  const f = D.rooms.map((j) => until(D, j)); for (const e of D.waiting) f[soonest(f)] += e.d;
  const r = soonest(f); return { room: r, start: f[r], wait: f[r] - D.now };
}
export function call(D) {
  const { room, wait } = door(D), e = { call: D.calls.length + 1, name: `E${D.calls.length + 1}`, d: 60 + 5 * floor(D.u() * 8), at: D.now, state: 'waiting' }; D.calls.push(e);
  if (wait || D.rooms[room]) D.waiting.push(e); else enter(D, room, e); return e;
}

/** The question for solve(): the rooms as they are now, and the surgeries still to start. The waiting emergencies come first: each takes the first room to become free. */
export function problem(D, tries = D.plan ? 6 : 30) {
  const todo = D.todo = D.jobs.filter((j) => j.state === 'planned'), busy = D.rooms.map(Boolean), free = D.rooms.map((j) => { const t = until(D, j); if (j) j.end = t; return t; });
  for (const e of D.waiting) { const r = soonest(free); e.room = r; e.start = free[r]; e.end = free[r] += e.d; busy[r] = true; }
  return { free, busy, d: todo.map((j) => j.d), prev: D.plan && D.plan.map((l) => l.map((j) => todo.indexOf(j))), tries };
}
export const byStart = (p, q) => p.start - q.start || p.room - q.room;
/** The answer of solve() becomes the plan. D.movers: the surgeries that have now changed room, or their order in the room. */
export function accept(D, s) {
  const old = D.plan, plan = s.rooms.map((l) => l.map((i) => D.todo[i])); D.movers = [];
  plan.forEach((l, r) => {
    if (old) { // the longest part of the list that kept room and order stays; the others have moved
      const rank = (j) => old[r].indexOf(j), runs = []; let kept = []; // runs: for each surgery of the old list, the longest part that stays and ends with it
      for (const j of l) if (rank(j) >= 0) { let q = []; for (const p of runs) if (p.length > q.length && rank(p[p.length - 1]) < rank(j)) q = p; runs.push(q = [...q, j]); if (q.length > kept.length) kept = q; }
      for (const j of l) if (!kept.includes(j)) D.movers.push(j);
    }
    l.forEach((j) => { j.room = r; });
  });
  D.todo.forEach((j, i) => { j.start = s.start[i]; j.end = j.start + j.d; }); if (!old) plan.flat().sort(byStart).forEach((j, i) => { j.name = `P${i + 1}`; }); // P: a patient
  D.plan = plan; D.plans++; go(D);
}

/** When the day ends: the last end, real or expected. */
export const dayEnd = (D) => max(...[...D.done, ...D.rooms.filter(Boolean), ...D.waiting, ...D.plan.flat()].map((j) => j.end));
export const over = (D) => D.now >= CLOSE && !D.waiting.length && !D.rooms.some(Boolean) && !D.plan.some((l) => l.length);
/** The film sends an emergency by itself: from the given minute on, as soon as every room is busy and the expected wait is from 8 to 13 minutes; after an hour, in any case. */
export const cue = (D, from) => { if (D.now < from || D.waiting.length) return false; const { wait } = door(D); return (wait >= 8 && wait <= WINDOW - 2) || D.now >= from + 60; };
