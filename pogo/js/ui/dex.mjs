// pogo/js/ui/dex.mjs - onglet Pokédex : recherche, statut, tri, panneau « Filtres ⇅ », grille de cases à cocher.
import { h, pagedGrid } from './dom.mjs';
import { flagsOf, setFlag, setWanted } from '../collection.mjs';
import {
  GENS, TYPES, FORM_KINDS, SORTS, RELEASES, STATUSES, applicableFlags, filterEntries, sortEntries, isReleased,
} from '../dex-view.mjs';

// Pictos courts des cases (le libellé complet est en title / aria-label).
export const FLAG_ICON = {
  caught: '✓', shiny: '✨', lucky: '🍀', shadow: '🔥', purified: '🕊️', hundo: '💯', dynamax: 'DX', gmax: 'GX', mega: 'M', dupe: '⇄',
};
const MISSING_FLAGS = ['caught', 'shiny', 'lucky', 'shadow', 'purified', 'hundo', 'dynamax', 'gmax', 'mega'];

export const pad = (n) => `#${String(n).padStart(4, '0')}`;
export const nameOf = (e, lang) => (lang === 'en' ? e.name.en : e.name.fr);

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

// Boutons des cases d'une entrée (réutilisés par la fiche détail). onChange() après chaque clic.
export function flagButtons(e, ctx, onChange) {
  const { t } = ctx;
  const f = flagsOf(ctx.state.collection, e.key);
  const box = h('div', { class: 'flags' });
  for (const flag of applicableFlags(e, f)) {
    const on = !!f[flag];
    const b = h('button', {
      type: 'button', class: `flag flag-${flag}`, 'aria-pressed': String(on),
      title: t(`flag.${flag}`), 'aria-label': t(`flag.${flag}`), text: FLAG_ICON[flag],
    });
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      ctx.save(setFlag(ctx.state.collection, e.key, flag, !on));
      onChange();
    });
    box.append(b);
  }
  return box;
}

export function wantedButton(e, ctx, onChange) {
  const on = !!ctx.state.collection.wanted?.[e.key];
  const b = h('button', {
    type: 'button', class: 'want', 'aria-pressed': String(on), title: ctx.t('wanted.toggle'), 'aria-label': ctx.t('wanted.toggle'), text: on ? '★' : '☆',
  });
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    ctx.save(setWanted(ctx.state.collection, e.key, !on));
    onChange();
  });
  return b;
}

export function dexCard(e, ctx, onToggled) {
  const { t, state } = ctx;
  const f = flagsOf(state.collection, e.key);
  // La fiche détail garde ce rappel : on retrouve la carte affichée (elle a pu être redessinée entre-temps).
  const redraw = () => {
    const el = card.isConnected ? card : document.querySelector(`.dex-card[data-key="${CSS.escape(e.key)}"]`);
    el?.replaceWith(dexCard(e, ctx, onToggled));
    onToggled?.();
  };
  const src = f.shiny && e.shinyImage ? e.shinyImage : e.image;
  const fallback = () => h('div', { class: 'fallback', text: pad(e.dex) });
  let pic = fallback();
  if (src) {
    pic = h('img', { class: 'portrait', src, alt: nameOf(e, state.lang), loading: 'lazy', decoding: 'async' });
    pic.addEventListener('error', () => pic.replaceWith(fallback()), { once: true });
  }
  const released = isReleased(e);
  const card = h('article', {
    class: `card dex-card${f.caught ? ' is-caught' : ''}${f.shiny ? ' is-shiny' : ''}${released ? '' : ' is-unreleased'}`,
    dataset: { key: e.key }, tabindex: '0', title: t('detail.open'),
  },
    h('div', { class: 'portrait-wrap' }, pic, h('span', { class: 'dex-no', text: pad(e.dex) }), wantedButton(e, ctx, redraw),
      released ? null : h('span', { class: 'badge-unreleased', text: t('badge.unreleased') })),
    h('span', { class: 'name', text: nameOf(e, state.lang) }),
    h('span', { class: 'types' }, e.types.map((x) => h('span', { class: `type-pill type-${x}`, text: t(`type.${x}`) }))),
    flagButtons(e, ctx, redraw));
  const open = () => ctx.openDetail(e.key, redraw);
  card.addEventListener('click', open);
  card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target === card) open(); });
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
    const first = k === 'release' ? 'desc' : 'asc'; // dates : les plus récents d'abord
    prefs.sort = `${k}-${cur.key === k ? (cur.dir === 'asc' ? 'desc' : 'asc') : first}`;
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
  facet('releases', 'facet.release', RELEASES, (k) => h('span', { text: t(`release.${k}`) }), 'chip-release');
  facet('missing', 'facet.missing', MISSING_FLAGS, (m) => h('span', { text: `${FLAG_ICON[m]} ${t(`flag.${m}`)}` }), 'chip-missing');
  const reset = h('button', { type: 'button', class: 'reset', text: t('filter.reset') });
  reset.addEventListener('click', () => {
    for (const k of ['gens', 'types', 'formKinds', 'missing', 'releases']) prefs[k] = [];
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
    statusCount.get('missing').textContent = ` ${state.entries.filter((e) => isReleased(e) && !dex[e.key]?.caught).length}`;
    statusCount.get('wanted').textContent = ` ${Object.keys(state.collection.wanted || {}).length}`;
    statusCount.get('dupe').textContent = ` ${state.entries.filter((e) => dex[e.key]?.dupe).length}`;
    const shownCaught = list.filter((e) => dex[e.key]?.caught).length;
    results.firstChild.textContent = t('grid.count', { n: list.length, owned: shownCaught, total: list.length });
  };
  const draw = () => {
    const active = ['gens', 'types', 'formKinds', 'missing', 'releases'].reduce((n, k) => n + prefs[k].length, 0);
    badge.textContent = String(active);
    badge.hidden = !active;
    list = sortEntries(filterEntries(state.entries, state.collection.dex, { ...prefs, wanted: state.collection.wanted || {} }), prefs.sort, state.lang);
    results.replaceChildren(h('p', { class: 'grid-count' }));
    counts();
    if (!list.length) { results.append(h('p', { class: 'empty', text: t('grid.empty') })); return; }
    pagedGrid(results, list, (e) => dexCard(e, ctx, counts), t('grid.more'));
  };
  function changed() { ctx.savePrefs(); draw(); }
  root.append(wrap, results);
  draw();
}
