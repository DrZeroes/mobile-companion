// fgo/js/ui/ces.mjs - onglet Craft Essences.
import { h, selectEl, pagedGrid } from './dom.mjs';
import { ceCard } from './cards.mjs';
import { filterCes, CE_TYPES, activeCeFilterCount } from '../catalog-view.mjs';
import { misplacedCeLevels, moveCopiesToLevel } from '../collection.mjs';
import { CE_EFFECTS, CE_OBTAINS } from '../../scripts/lib/ce-details.mjs';

// Panneau « Effets » : boutons à sélection multiple (une CE doit avoir tous les effets choisis).
function effectPanel(ctx, prefs, pool, onChange) {
  const { t } = ctx;
  const counts = new Map();
  for (const c of pool) for (const e of c.effects || []) counts.set(e, (counts.get(e) || 0) + 1);
  const panel = h('details', { class: 'filter-panel', open: !!prefs.effectsOpen });
  panel.addEventListener('toggle', () => { prefs.effectsOpen = panel.open; ctx.savePrefs(); });
  const badge = h('span', { class: 'filter-count', text: String(prefs.effects.length), hidden: !prefs.effects.length });
  panel.append(h('summary', {}, h('span', { text: t('ceFilter.effects') }), badge));
  const group = h('div', { class: 'chip-group' });
  for (const e of CE_EFFECTS.filter((x) => counts.has(x))) {
    const on = () => prefs.effects.includes(e);
    const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(on()) },
      h('span', { text: t(`ceEffect.${e}`) }), h('span', { class: 'chip-n', text: String(counts.get(e)) }));
    btn.addEventListener('click', () => {
      prefs.effects = on() ? prefs.effects.filter((x) => x !== e) : [...prefs.effects, e];
      btn.setAttribute('aria-pressed', String(on()));
      badge.textContent = String(prefs.effects.length);
      badge.hidden = !prefs.effects.length;
      onChange();
    });
    group.append(btn);
  }
  const clear = h('button', { type: 'button', class: 'lang', text: t('ceFilter.clear'), onclick: () => { prefs.effects = []; ctx.savePrefs(); ctx.rerender(); } });
  panel.append(h('p', { class: 'chip-legend', text: t('ceFilter.effectsHint') }), group, h('p', {}, clear));
  return panel;
}

// Plus de 5 exemplaires et pas de niveau (ou un plus petit) : sans doute un niveau tapé dans la mauvaise case. On propose, sans rien changer d'office.
// Liste avant → après, une case par CE : les 6 et plus sont cochées ; les 2 à 5 et les CE sans niveau à monter
// (cartes EXP), peut-être de vrais doubles, ne le sont pas.
function levelFix(ctx, prefs) {
  const { t } = ctx;
  const { collection: col, ceById } = ctx.state;
  const lvMaxOf = (id) => ceById.get(id)?.lvMax;
  const sure = misplacedCeLevels(col, 6).filter((id) => lvMaxOf(id) !== 1);
  if (!sure.length || prefs.copiesOk) return null;
  const maybe = misplacedCeLevels(col, 2).filter((id) => !sure.includes(id));
  const after = moveCopiesToLevel(col, [...sure, ...maybe], lvMaxOf).ces;
  const picked = new Set(sure);
  const state = (own) => `${t('short.level')} ${own.level ?? '–'} · ${t('ces.copiesShort')} ${own.copies}`;
  const row = (id) => {
    const c = ceById.get(id);
    const was = col.ces[id];
    const now = after[id];
    const why = now.level === was.copies ? '' : t(now.level < was.copies ? 'ceFix.capped' : 'ceFix.was99');
    const box = h('input', { type: 'checkbox' });
    box.checked = picked.has(id);
    box.addEventListener('change', () => { if (box.checked) picked.add(id); else picked.delete(id); sync(); });
    return h('label', { class: 'ce-fix-row', dataset: { id } }, box,
      c?.image ? h('img', { src: c.image, alt: '', loading: 'lazy', width: 36, height: 36 }) : null,
      h('span', { class: 'ce-fix-name', text: `${c?.name || `#${id}`} (${was.lb === 4 ? t('ces.lbMax') : t('ces.lbN', { n: was.lb })})` }),
      h('span', { class: 'ce-fix-change' }, h('span', { text: state(was) }), ' → ', h('b', { text: state(now) }), why ? h('small', { text: ` ${why}` }) : null));
  };
  const byCopies = (a, b) => col.ces[b].copies - col.ces[a].copies || Number(a) - Number(b);
  const group = (key, ids) => (ids.length ? h('div', { class: 'ce-fix-group' }, h('h3', { text: t(key, { n: ids.length }) }), h('div', { class: 'ce-fix-list' }, ids.sort(byCopies).map(row))) : null);
  const go = h('button', {
    type: 'button', class: 'lang',
    onclick: () => {
      if (!window.confirm(t('ceFix.confirm', { n: picked.size }))) return;
      ctx.save(moveCopiesToLevel(ctx.state.collection, [...picked], lvMaxOf));
      ctx.rerender();
    },
  });
  const sync = () => { go.textContent = t('ceFix.move', { n: picked.size }); go.disabled = !picked.size; };
  sync();
  return h('section', { class: 'ce-fix' }, h('p', { text: t('ceFix.text', { n: sure.length }) }),
    h('details', { class: 'ce-fix-detail', open: true }, h('summary', { text: t('ceFix.detail') }), group('ceFix.sure', sure), group('ceFix.maybe', maybe)),
    go,
    h('button', { type: 'button', class: 'lang', text: t('ceFix.no'), onclick: () => { prefs.copiesOk = true; ctx.savePrefs(); ctx.rerender(); } }));
}

export function render(root, ctx) {
  const { t } = ctx;
  const prefs = ctx.state.prefs.ces;
  const results = h('div');
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.ces));
    const list = filterCes(ctx.state.ces, { ...prefs, owned }).sort((a, b) => b.id - a.id);
    results.replaceChildren(h('p', { class: 'grid-count', text: t('ces.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: t('grid.empty') })); return; }
    pagedGrid(results, list, (c) => ceCard(c, ctx), t('grid.more'));
  };
  const resetTop = h('button', {
    type: 'button', class: 'reset reset-top',
    onclick: () => {
      Object.assign(prefs, { query: '', rarity: null, ceType: null, obtain: null, status: 'all', naOnly: true, effects: [] });
      ctx.savePrefs();
      ctx.rerender();
    },
  });
  const syncReset = () => {
    const n = activeCeFilterCount(prefs);
    resetTop.textContent = t('filter.resetN', { n });
    resetTop.hidden = n === 0;
  };
  const update = (key) => (v) => { prefs[key] = v; ctx.savePrefs(); draw(); syncReset(); };
  const pool = ctx.state.ces.filter((c) => !prefs.naOnly || c.naAvailable);
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholderCe'), value: prefs.query });
  search.addEventListener('input', () => update('query')(search.value));
  const fix = levelFix(ctx, prefs);
  if (fix) root.append(fix);
  root.append(h('section', { class: 'controls' },
    search,
    selectEl([{ value: '', label: `${t('facet.rarity')} : ${t('filter.any')}` },
      ...[5, 4, 3, 2, 1].map((r) => ({ value: String(r), label: t(`rarity.${r}`) }))],
    prefs.rarity ?? '', update('rarity'), { 'aria-label': t('facet.rarity') }),
    selectEl([{ value: '', label: `${t('facet.ceType')} : ${t('filter.any')}` },
      ...CE_TYPES.map((c) => ({ value: c, label: t(`ceType.${c}`) }))],
    prefs.ceType ?? '', update('ceType'), { 'aria-label': t('facet.ceType') }),
    selectEl([{ value: '', label: `${t('detail.obtain')} : ${t('filter.any')}` },
      ...CE_OBTAINS.map((o) => ({ value: o, label: t(`ceObtain.${o}`) }))],
    prefs.obtain ?? '', update('obtain'), { 'aria-label': t('detail.obtain') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => update('status')(v ?? 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') }),
    resetTop,
    effectPanel(ctx, prefs, pool, () => { ctx.savePrefs(); draw(); syncReset(); })),
  results);
  syncReset();
  draw();
}
