// pogo/js/ui/dex.mjs - onglet Pokédex : recherche, statut, tri, panneau « Filtres ⇅ », grille de cases à cocher.
import { h, pagedGrid } from './dom.mjs';
import { flagsOf, setFlag } from '../collection.mjs';
import { GENS, TYPES, FORM_KINDS, SORTS, applicableFlags, filterEntries, sortEntries } from '../dex-view.mjs';

const STATUSES = ['all', 'caught', 'missing'];
// Pictos courts des cases (le libellé complet est en title / aria-label).
const FLAG_ICON = {
  caught: '✓', shiny: '✨', lucky: '🍀', shadow: '🔥', purified: '🕊️', hundo: '💯', dynamax: 'DX', gmax: 'GX', mega: 'M',
};
const MISSING_FLAGS = ['caught', 'shiny', 'lucky', 'shadow', 'purified', 'hundo', 'dynamax', 'gmax', 'mega'];

const pad = (n) => `#${String(n).padStart(4, '0')}`;
const nameOf = (e, lang) => (lang === 'en' ? e.name.en : e.name.fr);

function segmented(items, current, onPick, label) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const it of items) {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it.value === current) },
      h('span', { text: it.label }), it.extra || null);
    b.addEventListener('click', () => onPick(it.value, b));
    group.append(b);
  }
  return group;
}

export function dexCard(e, ctx, onToggled) {
  const { t, state } = ctx;
  const f = flagsOf(state.collection, e.key);
  const src = f.shiny && e.shinyImage ? e.shinyImage : e.image;
  const fallback = () => h('div', { class: 'fallback', text: pad(e.dex) });
  let pic = fallback();
  if (src) {
    pic = h('img', { class: 'portrait', src, alt: nameOf(e, state.lang), loading: 'lazy', decoding: 'async' });
    pic.addEventListener('error', () => pic.replaceWith(fallback()), { once: true });
  }
  const flags = h('div', { class: 'flags' });
  for (const flag of applicableFlags(e)) {
    const on = !!f[flag];
    const b = h('button', {
      type: 'button', class: `flag flag-${flag}`, 'aria-pressed': String(on),
      title: t(`flag.${flag}`), 'aria-label': t(`flag.${flag}`), text: FLAG_ICON[flag],
    });
    b.addEventListener('click', () => {
      ctx.save(setFlag(ctx.state.collection, e.key, flag, !on));
      const next = dexCard(e, ctx, onToggled);
      card.replaceWith(next);
      onToggled?.();
    });
    flags.append(b);
  }
  const card = h('article', { class: `card dex-card${f.caught ? ' is-caught' : ''}${f.shiny ? ' is-shiny' : ''}`, dataset: { key: e.key } },
    h('div', { class: 'portrait-wrap' }, pic, h('span', { class: 'dex-no', text: pad(e.dex) })),
    h('span', { class: 'name', text: nameOf(e, state.lang) }),
    h('span', { class: 'types' }, e.types.map((x) => h('span', { class: `type-pill type-${x}`, text: t(`type.${x}`) }))),
    flags);
  return card;
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.dex;
  const wrap = h('section', { class: 'controls' });

  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; changed(); });

  const statusCount = new Map();
  const status = segmented(STATUSES.map((s) => {
    const n = h('span', { class: 'seg-count' });
    statusCount.set(s, n);
    return { value: s, label: t(`status.${s}`), extra: n };
  }), prefs.status || 'all', (v) => {
    prefs.status = v;
    [...status.children].forEach((b, i) => b.setAttribute('aria-pressed', String(STATUSES[i] === v)));
    changed();
  }, t('filter.status'));

  const arrows = new Map();
  const parse = () => { const [key, dir] = String(prefs.sort || 'dex-asc').split('-'); return { key, dir }; };
  const syncSort = () => {
    const { key, dir } = parse();
    for (const k of SORTS) {
      arrows.get(k).textContent = k === key ? (dir === 'asc' ? ' ↑' : ' ↓') : '';
      arrows.get(k).parentNode?.setAttribute('aria-pressed', String(k === key));
    }
  };
  const sort = segmented(SORTS.map((k) => {
    const arrow = h('span', { class: 'sort-dir', 'aria-hidden': 'true' });
    arrows.set(k, arrow);
    return { value: k, label: t(`sort.${k}`), extra: arrow };
  }), parse().key, (k) => {
    const cur = parse();
    prefs.sort = `${k}-${cur.key === k && cur.dir === 'asc' ? 'desc' : 'asc'}`;
    syncSort();
    changed();
  }, t('filter.sort'));
  syncSort();

  // Panneau de filtres en boutons multi-sélection.
  const badge = h('span', { class: 'filter-count' });
  const panel = h('details', { class: 'filter-panel', open: !!prefs.panelOpen });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }), badge,
    h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })));
  const chipButtons = [];
  const facet = (prefKey, legend, values, label, cls) => {
    const group = h('div', { class: `chip-group ${cls}` });
    for (const v of values) {
      const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(prefs[prefKey].includes(v)) }, label(v));
      btn.addEventListener('click', () => {
        const set = new Set(prefs[prefKey]);
        if (set.has(v)) set.delete(v); else set.add(v);
        prefs[prefKey] = (prefKey === 'gens' ? GENS : values).filter((x) => set.has(x));
        btn.setAttribute('aria-pressed', String(set.has(v)));
        changed();
      });
      chipButtons.push({ btn, prefKey, v });
      group.append(btn);
    }
    panel.append(h('p', { class: 'chip-legend', text: t(legend) }), group);
  };
  facet('gens', 'facet.gen', GENS, (g) => h('span', { text: t(`gen.${g}`) }), 'chip-gen');
  facet('types', 'facet.type', TYPES, (x) => h('span', { class: `type-dot type-${x}`, text: t(`type.${x}`) }), 'chip-type');
  facet('formKinds', 'facet.form', FORM_KINDS, (k) => h('span', { text: t(`form.${k}`) }), 'chip-form');
  facet('missing', 'facet.missing', MISSING_FLAGS, (m) => h('span', { text: `${FLAG_ICON[m]} ${t(`flag.${m}`)}` }), 'chip-missing');
  const reset = h('button', { type: 'button', class: 'reset', text: t('filter.reset') });
  reset.addEventListener('click', () => {
    for (const k of ['gens', 'types', 'formKinds', 'missing']) prefs[k] = [];
    for (const c of chipButtons) c.btn.setAttribute('aria-pressed', 'false');
    changed();
  });
  panel.append(h('div', { class: 'filter-selects' }, reset));
  wrap.append(search, status, sort, panel);

  const results = h('div');
  let list = [];
  const counts = () => {
    const dex = state.collection.dex;
    const caught = state.entries.filter((e) => dex[e.key]?.caught).length;
    statusCount.get('all').textContent = ` ${state.entries.length}`;
    statusCount.get('caught').textContent = ` ${caught}`;
    statusCount.get('missing').textContent = ` ${state.entries.length - caught}`;
    const shownCaught = list.filter((e) => dex[e.key]?.caught).length;
    results.firstChild.textContent = t('grid.count', { n: list.length, owned: shownCaught, total: list.length });
  };
  const draw = () => {
    const active = ['gens', 'types', 'formKinds', 'missing'].reduce((n, k) => n + prefs[k].length, 0);
    badge.textContent = String(active);
    badge.hidden = !active;
    list = sortEntries(filterEntries(state.entries, state.collection.dex, prefs), prefs.sort, state.lang);
    results.replaceChildren(h('p', { class: 'grid-count' }));
    counts();
    if (!list.length) { results.append(h('p', { class: 'empty', text: t('grid.empty') })); return; }
    pagedGrid(results, list, (e) => dexCard(e, ctx, counts), t('grid.more'));
  };
  function changed() { ctx.savePrefs(); draw(); }
  root.append(wrap, results);
  draw();
}
