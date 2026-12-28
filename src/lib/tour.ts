// The places on the map of Europe, with the conferences held in each of them, in the order of the shortest closed tour
// that starts from home. The data are in places.yaml, events.yaml and service.yaml.
import yaml from 'js-yaml';
import { service } from './data';
import placesSrc from '../data/places.yaml?raw';
import eventsSrc from '../data/events.yaml?raw';
import { tourLength } from '../scripts/city/engine.js';
import { shortestTour } from './exact-tour';

interface Place { name: string; country: string; lat: number; lon: number; home?: boolean; side?: string; small?: boolean | 'phone'; short?: string; /** attended from home */ online?: boolean; /** not in Europe */ beyond?: boolean }
type Kind = 'conference' | 'school' | 'visit';
interface EventEntry { id: string; kind?: Kind | Kind[]; name: string; full?: string; place: string; start?: string | Date; end?: string | Date; when?: string; year?: number; venue?: string; url?: string; link?: string; did?: string | string[] }
export interface MapEvent { id: string; kinds: Kind[]; short: string; year: string; event: string; full?: string; when: string; venue?: string; url?: string; link?: string; did: string[]; sort: string }
/** soon: everything there is still to come. */
export interface Stop extends Place { events: MapEvent[]; soon: boolean; kinds: Kind[] }

const places = yaml.load(placesSrc) as Place[], entries = yaml.load(eventsSrc) as EventEntry[];

// ---------------------------------------------------------------- dates: "30 August – 2 September 2022"
const iso = (d?: string | Date) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d) : '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function range(a: string, b: string): string {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = (b || a).split('-').map(Number), M = (m: number) => MONTHS[m - 1];
  if (y1 !== y2) return `${d1} ${M(m1)} ${y1} – ${d2} ${M(m2)} ${y2}`;
  return m1 !== m2 ? `${d1} ${M(m1)} – ${d2} ${M(m2)} ${y1}` : d1 !== d2 ? `${d1}–${d2} ${M(m1)} ${y1}` : `${d1} ${M(m1)} ${y1}`;
}

// ---------------------------------------------------------------- what I did at each event, from service.yaml
const KIND: Record<string, string> = { 'Conference talks': 'Talk', 'Invited seminars': 'Invited seminar', 'Panels organised': 'Panel organised', 'PhD schools and courses': '' };
const did = new Map<string, string[]>(entries.map((e) => [e.id, [e.did ?? []].flat()]));
const errors: string[] = [], names = new Set(places.map((p) => p.name));
for (const g of service) for (const it of g.items) {
  if (!it.event) continue;
  const list = did.get(it.event); if (!list) { errors.push(`service.yaml: "${it.event}" is not in events.yaml`); continue; }
  const title = it.what.match(/\*([^*]+)\*/)?.[1], award = it.detail && /award|place/i.test(it.detail) ? ` (${it.detail})` : '';
  if (KIND[g.group] === '') continue; // the name of the school says it all
  // first the part in the organisation, then talks and panels
  if (KIND[g.group] && title) list.push(`${KIND[g.group]}: *${title}*${award}`); else list.unshift(it.what.split(',')[0]);
}
for (const e of entries) {
  if (e.place && !names.has(e.place)) errors.push(`events.yaml: "${e.place}" (${e.id}) is not in places.yaml`);
  if (!e.name) errors.push(`events.yaml: "${e.id}" has no name`);
  if ([e.start, e.end].some((x) => x && !/^\d{4}-\d{2}-\d{2}$/.test(iso(x)))) errors.push(`events.yaml: write the dates of "${e.id}" as YYYY-MM-DD, for instance 2027-09-07`);
}
for (const p of places) if (!entries.some((e) => e.place === p.name)) errors.push(`places.yaml: ${p.name} has no event in events.yaml`);
const FIELDS: Record<string, string[]> = { 'events.yaml': ['id', 'kind', 'name', 'full', 'place', 'start', 'end', 'when', 'year', 'venue', 'url', 'link', 'did'], 'places.yaml': ['name', 'short', 'country', 'lat', 'lon', 'home', 'side', 'small', 'online', 'beyond'] };
for (const [file, rows] of [['events.yaml', entries], ['places.yaml', places]] as unknown as [string, Record<string, unknown>[]][]) for (const r of rows) for (const k of Object.keys(r)) {
  if (!FIELDS[file].includes(k)) errors.push(`${file}, ${r.id ?? r.name}: "${k}" is not a field. A text with a comma needs quotes: "..."; numbers take a point: 38.72`);
}
entries.forEach((e, i) => { if (entries.findIndex((x) => x.id === e.id) !== i) errors.push(`events.yaml: the id "${e.id}" is used twice`); });
for (const p of places) if (p.short && !p.name.startsWith(p.short)) errors.push(`places.yaml: the short name of ${p.name} must be the beginning of its name`);
for (const p of places) if (!p.country || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) errors.push(`places.yaml: ${p.name} needs country, lat and lon`);
// the coasts of the map go from 28 to 63 degrees north and from 14 west to 36 east
for (const p of places) if (!p.beyond && (p.lat < 29 || p.lat > 62 || p.lon < -13 || p.lon > 35)) errors.push(`places.yaml: ${p.name} is outside the map, which shows only Europe. Check lat and lon; for a conference elsewhere remove this line and write place: "" in events.yaml: the talk stays in Talks & service`);
if (errors.length) throw new Error(`The map of Europe has ${errors.length} problem(s):\n - ${errors.join('\n - ')}`);

export const eventById = new Map(entries.map((e) => [e.id, e]));
const eventsOf = (place: string): MapEvent[] => entries.filter((e) => e.place === place).map((e) => {
  const a = iso(e.start), b = iso(e.end), when = String(e.when ?? (a ? range(a, b) : '')), year = String(e.year ?? (a ? a.slice(0, 4) : when.match(/\d{4}/)?.[0] ?? ''));
  return { id: e.id, kinds: [e.kind ?? 'conference'].flat() as Kind[], short: e.name, year, event: e.name, full: e.full, when, venue: e.venue, url: e.url, link: e.link, did: did.get(e.id) ?? [], sort: a || year };
}).sort((x, y) => y.sort.localeCompare(x.sort));
/** Everything in this place begins after today, the day of the build. */
const today = new Date().toISOString().slice(0, 10), soon = (place: string) => entries.filter((e) => e.place === place).every((e) => iso(e.start) > today);

/** What happened in a place, the first one gives the colour of its dot. */
const kindsOf = (place: string) => (['conference', 'visit', 'school'] as Kind[]).filter((k) => eventsOf(place).some((e) => e.kinds.includes(k)));

// ---------------------------------------------------------------- the shortest tour
const RAD = Math.PI / 180;
/** Great-circle distance in kilometres. */
function km(a: Place, b: Place): number {
  const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(s));
}
/** A good tour to begin with: nearest neighbour from every city, improved by reversing and moving stretches. */
function heuristic(d: number[][]): { len: number; tour: number[] } {
  let best = { len: Infinity, tour: [] as number[] };
  for (let s = 0; s < d.length; s++) {
    let t = [s]; while (t.length < d.length) { const l = t[t.length - 1]; t.push(d.map((_, i) => i).filter((i) => !t.includes(i)).sort((a, b) => d[l][a] - d[l][b])[0]); }
    for (let go = true; go;) { go = false; for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= t.length; j++) for (const q of [[...t.slice(0, i), ...t.slice(i, j).reverse(), ...t.slice(j)], ...(j < t.length ? [[...t.slice(0, i), ...t.slice(i + 1, j + 1), t[i], ...t.slice(j + 1)], [...t.slice(0, i), t[j], ...t.slice(i, j), ...t.slice(j + 1)]] : [])]) if (tourLength(d, q) < tourLength(d, t) - 1e-9) { t = q; go = true; } }
    if (tourLength(d, t) < best.len) { const h = t.indexOf(0); best = { len: tourLength(d, t), tour: [...t.slice(h), ...t.slice(0, h)] }; }
  }
  return best;
}

const all = places.filter((p) => !p.online).sort((a, b) => Number(!!b.home) - Number(!!a.home)), d = all.map((a) => all.map((b) => km(a, b)));
const best = shortestTour(d, heuristic(d).tour);
/** The places in the order of the shortest tour, starting from home. */
export const stops: Stop[] = best.tour.map((i: number) => ({ ...all[i], side: all[i].side ?? 'right', events: eventsOf(all[i].name), soon: soon(all[i].name), kinds: kindsOf(all[i].name) }));
/** The places where I took part online: on the map, outside the tour. */
export const online: Stop[] = places.filter((p) => p.online).map((p) => ({ ...p, side: p.side ?? 'right', events: eventsOf(p.name), soon: false, kinds: kindsOf(p.name) }));
export const length = Math.round(best.len / 10) * 10, proven = best.proven;
