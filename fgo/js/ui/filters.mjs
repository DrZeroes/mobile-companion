// fgo/js/ui/filters.mjs - barre des listes de servants :
//   ligne du haut : recherche + statut (Tous / Possédés / Manquants / Voulus) + boutons de tri (sens inversable) ;
//   panneau « Filtres ⇅ » : boutons (classe, rareté, carte, cible, obtention), attribut, genre, serveur, traits.
import { h, selectEl } from './dom.mjs';
import {
  CHIP_FACETS, SELECT_FACETS, SORTS, DEFAULT_DIR, facetOptions, labelKey, classIconUrl, selectedValues, toggleValue,
  parseSort, nextSort, sortRank, traitLabel, traitOptions, activeFilterCount, FOU_FIELDS, normFouRange } from '../catalog-view.mjs';

const STATUSES = ['all', 'owned', 'missing', 'wanted'];

function chipIcon(facet, value) {
  if (facet === 'classGroup') {
    const src = classIconUrl(value);
    return src ? h('img', { src, alt: '', loading: 'lazy' }) : null;
  }
  if (facet === 'npCard') return h('span', { class: `card-dot np-${value}`, 'aria-hidden': 'true' });
  return null;
}

// Groupe de boutons exclusifs (un seul actif) ; renvoie l'élément et met à jour aria-pressed au clic.
function segmented(items, current, onPick, label) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const it of items) {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it.value === current) },
      h('span', { text: it.label }), it.extra || null);
    b.addEventListener('click', (e) => onPick(it.value, b, e));
    group.append(b);
  }
  return group;
}

function statusControl(ctx, prefs, onChange) {
  const { t } = ctx;
  const group = segmented(STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), prefs.status || 'all', (v) => {
    prefs.status = v;
    for (const b of group.children) b.setAttribute('aria-pressed', 'false');
    group.children[STATUSES.indexOf(v)].setAttribute('aria-pressed', 'true');
    onChange(false);
  }, t('filter.status'));
  return group;
}

function sortControl(ctx, prefs, onChange, sorts = SORTS) {
  const { t } = ctx;
  const arrows = new Map();
  const sync = () => {
    for (const k of sorts) {
      const arrow = arrows.get(k); // la flèche est dans son bouton ; « 1↓ 2↑ » en tri multiple
      const r = sortRank(prefs.sort, k);
      arrow.textContent = r ? ` ${r.multi ? r.pos : ''}${r.dir === 'asc' ? '↑' : '↓'}` : '';
      arrow.parentNode?.setAttribute('aria-pressed', String(!!r));
    }
  };
  const items = sorts.map((k) => {
    const arrow = h('span', { class: 'sort-dir', 'aria-hidden': 'true' });
    arrows.set(k, arrow);
    return { value: k, label: t(`sort.${k}`), extra: arrow };
  });
  const group = segmented(items, parseSort(prefs.sort).key, (k, _b, e) => {
    prefs.sort = nextSort(prefs.sort, k, !!e?.shiftKey);
    sync();
    onChange(false);
  }, t('filter.sort'));
  group.title = t('filter.sortHelp');
  group.classList.add('sort-group');
  sync();
  return group;
}

function traitPicker(ctx, prefs, pool, onChange) {
  const { t } = ctx;
  const box = h('div', { class: 'trait-picker' });
  const tags = h('div', { class: 'trait-tags' });
  const options = traitOptions(pool);
  const draw = () => {
    const chosen = prefs.traits || [];
    tags.replaceChildren(...chosen.map((tr) => h('button', {
      type: 'button', class: 'trait-tag', title: t('filter.traitRemove', { trait: traitLabel(tr) }),
      onclick: () => { prefs.traits = chosen.filter((x) => x !== tr); draw(); onChange(false); },
    }, h('span', { text: traitLabel(tr) }), h('span', { 'aria-hidden': 'true', text: ' ×' }))));
    const select = selectEl(
      [{ value: '', label: t('filter.traitAdd') },
        ...options.filter((o) => !chosen.includes(o.name)).map((o) => ({ value: o.name, label: `${traitLabel(o.name)} (${o.count})` }))],
      '', (v) => { if (!v) return; prefs.traits = [...chosen, v]; draw(); onChange(false); },
      { 'aria-label': t('filter.trait') },
    );
    box.replaceChildren(select, tags);
  };
  draw();
  return box;
}

// onChange(false) : relancer le filtrage ; onChange(true) : reconstruire toute la vue (réinitialisation).
// Plages de Fou ATK / PV : « ≥ [min] ≤ [max] » (Ma Chaldéa).
function fouRanges(ctx, prefs, onChange) {
  const { t } = ctx;
  prefs.fou = normFouRange(prefs.fou);
  const box = h('div', { class: 'fou-ranges' });
  for (const f of FOU_FIELDS) {
    const inp = (side) => {
      const i = h('input', { type: 'number', class: 'num-in fou-in', min: 0, max: 3000, step: 10, placeholder: t(`filter.${side}`), 'aria-label': `${t(`field.${f}`)} ${t(`filter.${side}`)}` });
      i.value = prefs.fou[f][side] ?? '';
      i.addEventListener('change', () => { prefs.fou = normFouRange({ ...prefs.fou, [f]: { ...prefs.fou[f], [side]: i.value } }); onChange(false); });
      return i;
    };
    box.append(h('span', { class: 'fou-range' }, h('strong', { text: t(`field.${f}`) }), ' ≥ ', inp('min'), ' ≤ ', inp('max')));
  }
  return box;
}

// Section repliable du panneau Filtres : titre + nombre de choix actifs ; ouverte si l'utilisateur l'a ouverte
// (mémorisé dans prefs.facetOpen) ou, par défaut, si un choix y est actif.
function foldSection(ctx, prefs, key, title, count, body) {
  prefs.facetOpen ||= {};
  const n = h('span', { class: 'facet-count' });
  const sync = () => { const c = count(); n.textContent = c ? ` (${c})` : ''; };
  sync();
  const sec = h('details', { class: `facet-sec facet-${key}`, open: prefs.facetOpen[key] ?? count() > 0 },
    h('summary', { class: 'chip-legend' }, h('span', { text: title }), n), body);
  sec.addEventListener('toggle', () => { prefs.facetOpen[key] = sec.open; ctx.savePrefs(); });
  return { sec, sync };
}

export function filterBar(ctx, prefs, pool, { showStatus = true, sorts = SORTS, fouRange = false } = {}, onChange0) {
  const { t } = ctx;
  const wrap = h('section', { class: 'controls' });
  // Bouton « ↺ Réinitialiser (n) » dans la barre du haut, visible seulement si un filtre est actif.
  const resetTop = h('button', {
    type: 'button', class: 'reset reset-top',
    onclick: () => {
      Object.assign(prefs, { query: '', filters: {}, traits: [], naOnly: true, sort: 'id-desc' });
      if (showStatus) prefs.status = 'all';
      if (fouRange) prefs.fou = normFouRange(null);
      onChange0(true);
    },
  });
  const syncReset = () => {
    const n = activeFilterCount(prefs, { showStatus });
    resetTop.textContent = t('filter.resetN', { n });
    resetTop.hidden = n === 0;
  };
  const onChange = (full) => { onChange0(full); syncReset(); };
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });
  wrap.append(search);
  if (showStatus) wrap.append(statusControl(ctx, prefs, onChange));
  wrap.append(sortControl(ctx, prefs, onChange, sorts), resetTop);
  syncReset();

  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen !== false });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }),
    h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })));

  for (const f of CHIP_FACETS) {
    const values = facetOptions(pool, f);
    if (!values.length) continue;
    const group = h('div', { class: `chip-group chip-${f}` });
    const fold = foldSection(ctx, prefs, f, t(`facet.${f}`), () => selectedValues(prefs.filters[f]).length, group);
    for (const v of values) {
      const on = selectedValues(prefs.filters[f]).includes(String(v));
      const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(on) },
        chipIcon(f, v), h('span', { text: t(labelKey(f, v)) }));
      btn.addEventListener('click', () => {
        prefs.filters[f] = toggleValue(prefs.filters[f], v);
        btn.setAttribute('aria-pressed', String(selectedValues(prefs.filters[f]).includes(String(v))));
        fold.sync();
        onChange(false);
      });
      group.append(btn);
    }
    panel.append(fold.sec);
  }

  const traitFold = foldSection(ctx, prefs, 'traits', t('filter.trait'), () => (prefs.traits || []).length,
    traitPicker(ctx, prefs, pool, (full) => { traitFold.sync(); onChange(full); }));
  panel.append(traitFold.sec);

  const selects = h('div', { class: 'filter-selects' });
  for (const f of SELECT_FACETS) {
    const options = [
      { value: '', label: `${t(`facet.${f}`)} : ${t('filter.any')}` },
      ...facetOptions(pool, f).map((v) => ({ value: String(v), label: t(labelKey(f, v)) })),
    ];
    selects.append(selectEl(options, selectedValues(prefs.filters[f])[0] ?? '',
      (v) => { prefs.filters[f] = v; onChange(false); }, { 'aria-label': t(`facet.${f}`) }));
  }
  selects.append(
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => { prefs.naOnly = v !== 'all'; onChange(false); }, { 'aria-label': t('filter.server') }),
  );
  panel.append(selects);
  if (fouRange) {
    const fouCount = () => FOU_FIELDS.reduce((n, f) => n + (prefs.fou?.[f]?.min != null) + (prefs.fou?.[f]?.max != null), 0);
    const fouFold = foldSection(ctx, prefs, 'fou', t('filter.fou'), fouCount, fouRanges(ctx, prefs, (full) => { fouFold.sync(); onChange(full); }));
    panel.append(fouFold.sec);
  }
  wrap.append(panel);
  return wrap;
}
