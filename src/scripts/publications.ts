// The filters of the page Publications. Within a group the choices add up (truck and drone OR covering tour), between groups they
// restrict (AND a journal AND a year). Every choice shows how many papers it would give with the others in place; those that give none are off.
// The address keeps the choices (?topic=truck-and-drone&year=2024), so that a filtered list can be sent to someone.
const FACETS = ['topic', 'method', 'type', 'year', 'venue', 'author', 'only'] as const;
type Facet = (typeof FACETS)[number];
const root = document.getElementById('pub-filters')!, items = [...document.querySelectorAll<HTMLElement>('.pub')], groups = [...document.querySelectorAll<HTMLElement>('[data-year-group]')];
const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-facet]')], tags = [...document.querySelectorAll<HTMLAnchorElement>('.pub-tags a')];
const search = document.getElementById('pub-search') as HTMLInputElement, now = document.getElementById('pub-now')!, count = document.getElementById('pub-count')!, chosen = document.getElementById('pub-chosen')!, empty = document.getElementById('pub-empty')!, years = root.querySelector('.years')!;
const drops = [...root.querySelectorAll<HTMLElement>('.drop')].map((el) => ({ el, btn: el.querySelector<HTMLButtonElement>('.drop-btn')!, menu: el.querySelector<HTMLElement>('.menu')!, body: el.querySelector<HTMLElement>('.menu-body')!, clear: el.querySelector<HTMLButtonElement>('.menu-clear')!, show: el.querySelector<HTMLButtonElement>('.menu-show')!, facets: [...new Set([...el.querySelectorAll<HTMLElement>('[data-facet]')].map((b) => b.dataset.facet as Facet))] }));
const clears = [...document.querySelectorAll<HTMLElement>('[data-clear]')];
// "Rodríguez-Chía" is found by "rodriguez chia"; the abstracts are searched too.
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const text = new Map(items.map((el) => [el, fold([el.dataset.search, el.dataset.year, el.querySelector('.abs-text')?.textContent].join(' '))]));
const has = new Map(items.map((el) => [el, Object.fromEntries(FACETS.map((f) => [f, new Set((el.dataset[f] ?? '').split(' ').filter(Boolean))])) as Record<Facet, Set<string>>]));
const on = Object.fromEntries(FACETS.map((f) => [f, new Set<string>()])) as Record<Facet, Set<string>>;
/** The words of a choice, from its button. */
const names = new Map<string, string>();
for (const b of buttons) names.set(`${b.dataset.facet} ${b.dataset.value}`, b.dataset.name!);

{ const p = new URLSearchParams(location.search); for (const f of FACETS) for (const v of (p.get(f) ?? '').split(',')) if (names.has(`${f} ${v}`)) on[f].add(v); search.value = p.get('q') ?? ''; }

const fits = (el: HTMLElement, f: Facet) => { const h = has.get(el)![f], w = [...on[f]]; return !w.length || (f === 'only' ? w.every((v) => h.has(v)) : w.some((v) => h.has(v))); };
let before = new Set(items);
function apply(updateUrl = true) {
  const q = search.value.trim(), words = q.split(/\s+/).map(fold).flatMap((w) => (/(^| )\S{1,2}( |$)/.test(w) ? [w] : w.split(' '))).filter(Boolean);
  const found = items.filter((el) => words.every((w) => text.get(el)!.includes(w))), shown = new Set(found.filter((el) => FACETS.every((f) => fits(el, f))));
  for (const el of items) { el.hidden = !shown.has(el); el.classList.toggle('enter', shown.has(el) && !before.has(el)); }
  before = shown;
  for (const g of groups) g.hidden = !g.querySelector('.pub:not([hidden])');
  // how many papers each choice would give
  const other = Object.fromEntries(FACETS.map((f) => [f, found.filter((el) => FACETS.every((g) => (g === f && f !== 'only') || fits(el, g)))])) as Record<Facet, HTMLElement[]>;
  const would = (f: Facet, v: string) => other[f].filter((el) => has.get(el)![f].has(v)).length;
  for (const b of buttons) {
    const f = b.dataset.facet as Facet, v = b.dataset.value!, n = would(f, v), pressed = on[f].has(v); b.setAttribute('aria-pressed', String(pressed)); b.disabled = !n && !pressed; b.querySelector('.n')!.textContent = String(n);
    if (f === 'year') b.style.setProperty('--n', String(n)); else if (f === 'venue' || f === 'author') b.hidden = b.disabled; // long lists show only what is there
  }
  years.classList.toggle('some', on.year.size > 0);
  for (const g of root.querySelectorAll<HTMLElement>('.opts')) g.hidden = !g.querySelector('.opt:not([hidden])');
  for (const { btn, clear, show, facets } of drops) {
    const n = facets.reduce((s, f) => s + on[f].size, 0), badge = btn.querySelector('b')!; badge.textContent = String(n); badge.hidden = !n; btn.classList.toggle('on', n > 0); clear.disabled = !n;
    show.textContent = shown.size ? `Show ${shown.size} ${shown.size === 1 ? 'paper' : 'papers'}` : 'No papers';
  }
  for (const a of tags) a.toggleAttribute('aria-current', on[a.dataset.facet as Facet].has(a.dataset.value!)); for (const a of tags) if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true');
  const picked = FACETS.flatMap((f) => [...on[f]].map((v) => [f, v] as [Facet, string])), any = picked.length > 0 || q !== '';
  count.textContent = any ? `${shown.size} of ${items.length} papers` : `${items.length} papers`; empty.hidden = shown.size > 0; for (const c of clears) c.hidden = !any;
  chosen.replaceChildren(...picked.map(([f, v]) => { const li = document.createElement('li'), b = document.createElement('button'), name = names.get(`${f} ${v}`)!; b.type = 'button'; b.textContent = name; b.setAttribute('aria-label', `Remove the filter ${name}`); b.onclick = () => { const i = [...chosen.children].indexOf(li); on[f].delete(v); apply(); ((chosen.children[Math.min(i, chosen.children.length - 1)]?.firstChild as HTMLElement) ?? search).focus({ preventScroll: true }); }; li.append(b); return li; }));
  if (!updateUrl) return;
  const p = FACETS.filter((f) => on[f].size).map((f) => `${f}=${[...on[f]].join(',')}`); if (q) p.push(`q=${encodeURIComponent(q)}`);
  try { history.replaceState(null, '', p.length ? `?${p.join('&')}` : location.pathname); } catch {}
}
const toList = () => now.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
const toggle = (f: Facet, v: string) => { if (!on[f].delete(v)) on[f].add(v); apply(); };

for (const b of buttons) b.addEventListener('click', () => toggle(b.dataset.facet as Facet, b.dataset.value!));
// A keyword under a paper: the same as its button above. The list gets shorter, so the page goes back to its start.
for (const a of tags) a.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); toggle(a.dataset.facet as Facet, a.dataset.value!);
  if (now.getBoundingClientRect().top < 70) toList();
});
search.addEventListener('input', () => apply());
// The menus: one open at a time, under the buttons; a click elsewhere, Esc or "Show" closes it.
type Drop = (typeof drops)[number];
let opened: Drop | null = null;
function place({ btn, menu }: Drop) { menu.style.top = `${root.offsetHeight + 6}px`; /* below all the buttons, so that none is covered on a phone */ menu.style.left = `${Math.max(0, Math.min(btn.offsetLeft, root.clientWidth - menu.offsetWidth))}px`; }
function open(d: Drop | null) {
  if (opened) { opened.menu.hidden = true; opened.btn.setAttribute('aria-expanded', 'false'); }
  opened = d; if (d) { d.menu.hidden = false; d.btn.setAttribute('aria-expanded', 'true'); d.body.scrollTop = 0; place(d); }
}
for (const d of drops) {
  d.btn.addEventListener('click', () => open(opened === d ? null : d));
  d.clear.addEventListener('click', () => { for (const f of d.facets) on[f].clear(); apply(); d.btn.focus({ preventScroll: true }); });
  d.show.addEventListener('click', () => { open(null); d.btn.focus({ preventScroll: true }); const r = now.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight * 0.75) toList(); });
  d.el.addEventListener('focusout', (e) => { const to = e.relatedTarget as Node | null; if (opened === d && to && !d.el.contains(to)) open(null); });
}
root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && opened) { const { btn } = opened; e.stopPropagation(); open(null); btn.focus({ preventScroll: true }); } });
document.addEventListener('pointerdown', (e) => { if (opened && !opened.el.contains(e.target as Node)) open(null); });
addEventListener('resize', () => { if (opened) place(opened); });
for (const c of clears) c.addEventListener('click', () => { for (const f of FACETS) on[f].clear(); search.value = ''; apply(); search.focus({ preventScroll: true }); });
document.documentElement.style.overflowAnchor = 'none'; // the page stays where it is while the list changes
root.hidden = now.hidden = false; // filters need JavaScript; without it the full list is shown
apply(false); // keep the address as it is, so /publications/#paper still scrolls to the paper
