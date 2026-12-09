// fgo/js/ui/catalogue.mjs - onglet Catalogue.
import { h, pagedGrid } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { servantCard } from './cards.mjs';
import { filterServants, sortServants, SORTS, tierValue } from '../catalog-view.mjs';

const CATALOGUE_SORTS = [...SORTS, 'tierAm', 'tierGp'];

export function render(root, ctx) {
  const prefs = ctx.state.prefs.catalogue;
  const results = h('div');
  const draw = () => {
    const col = ctx.state.collection;
    const tiers = ctx.state.tiers || {};
    // Rangs des tier lists, pour les tris Tier JP / Tier EN (non classé → fin de liste).
    const units = Object.fromEntries(Object.entries(tiers).map(([id, r]) => [id, { tierAm: tierValue(r.am), tierGp: tierValue(r.gp) }]));
    const list = sortServants(filterServants(ctx.state.servants, {
      ...prefs, owned: new Set(Object.keys(col.servants)), wanted: new Set(Object.keys(col.wanted)),
    }), prefs.sort, units);
    // Servants non possédés grisés (seulement si la collection n'est pas vide).
    results.classList.toggle('dim-unowned', Object.keys(col.servants).length > 0);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('grid.empty') })); return; }
    pagedGrid(results, list, (s) => servantCard(s, ctx), ctx.t('grid.more'));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, ctx.state.servants, { sorts: CATALOGUE_SORTS }, onChange), results);
  draw();
}
