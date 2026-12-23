// fgo/js/ui/resources.mjs - onglet Ressources : inventaire, besoins de tous les projets et ce qui manque.
import { h } from './dom.mjs';
import { itemList, commonItems, otherItems, parseAmount, resourceGroup, RESOURCE_GROUPS, embersNeeded, sumCosts } from '../projects.mjs';
import { classScoreCosts } from '../class-score.mjs';
import { loadBoards } from './class-score.mjs';
import { setItem } from '../collection.mjs';
import { loadMats, projectTotals, fmt, fmtQp, MAIN_ICONS } from './projects.mjs';

const SHOWS = ['missing', 'needed', 'all'];

// Ligne d'inventaire : « j'en ai [ ] / besoin → manque ». need = 0 : aucun projet n'en demande.
// n peut être une fonction (braises 5★ : le besoin baisse avec les braises 4★ en stock).
function stockRow({ id, name, icon, n: needOf }, ctx, sync) {
  const needFn = typeof needOf === 'function' ? needOf : () => needOf;
  const { t } = ctx;
  const big = id === 'qp';
  const show = (n) => (big ? fmtQp(n) : fmt(n));
  const have = () => ctx.state.collection.items?.[id] || 0;
  const input = h('input', { type: 'text', inputmode: big ? 'text' : 'numeric', class: 'num-in stock-in', placeholder: '0', 'aria-label': t('project.have', { name }), title: big ? t('project.qpHelp') : t('project.have', { name }) });
  const state = h('span', { class: 'stock-state' });
  const row = h('label', { class: 'stock' },
    icon ? h('img', { src: icon, alt: '', loading: 'lazy' }) : null,
    h('span', { class: 'stock-name', text: name }), input, state,
    /^\d+$/.test(id) ? h('button', { type: 'button', class: 'stock-farm', text: '📍', title: t('farm.open', { name }), 'aria-label': t('farm.open', { name }), onclick: (e) => { e.preventDefault(); ctx.openFarmDetail(id); } }) : null);
  row.sync = () => {
    const n = have();
    const need = needFn();
    row.need = need;
    input.value = n ? (big ? fmtQp(n) : String(n)) : '';
    if (!need) { state.replaceChildren(); row.classList.remove('is-ok'); return; }
    const miss = Math.max(0, need - n);
    row.classList.toggle('is-ok', !miss);
    state.replaceChildren(`/ ${show(need)} `, h('strong', { text: miss ? t('project.missing', { n: show(miss) }) : '✓' }));
  };
  input.addEventListener('change', () => { ctx.save(setItem(ctx.state.collection, id, parseAmount(input.value))); row.sync(); sync(); });
  row.sync();
  row.dataset.name = name;
  return row;
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.resources;
  const body = h('div', { class: 'resources' });
  let query = '';
  let groups = [];

  // Compteurs à jour pendant la saisie ; les lignes ne disparaissent pas sous les doigts.
  const syncCounts = () => {
    for (const g of groups) {
      const need = g.rows.filter((r) => r.need);
      g.count.textContent = need.length ? t('resources.count', { ok: need.filter((r) => r.classList.contains('is-ok')).length, n: need.length }) : '';
    }
  };
  const applyFilter = () => {
    const q = query.trim().toLowerCase();
    let shown = 0;
    for (const g of groups) {
      let n = 0;
      for (const r of g.rows) {
        r.hidden = !((prefs.show === 'all' || (r.need && (prefs.show === 'needed' || !r.classList.contains('is-ok')))) && r.dataset.name.toLowerCase().includes(q));
        if (!r.hidden) n += 1;
      }
      g.el.hidden = !n;
      shown += n;
    }
    empty.hidden = shown > 0;
    empty.textContent = t(prefs.show === 'missing' && !q && groups.some((g) => g.rows.some((r) => r.need)) ? 'resources.allGood' : 'resources.empty');
  };
  const empty = h('p', { class: 'empty', hidden: true });

  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('resources.search') });
  search.addEventListener('input', () => { query = search.value; applyFilter(); });
  const seg = h('div', { class: 'segmented', role: 'group' }, SHOWS.map((k) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(prefs.show === k), text: t(`resources.${k}`),
    onclick: () => {
      prefs.show = k;
      ctx.savePrefs();
      [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(SHOWS[i] === k)));
      applyFilter();
    },
  })));
  const foldAll = (open) => { for (const g of groups) g.el.open = open; };
  root.append(h('section', { class: 'controls' }, search, seg,
    h('button', { type: 'button', class: 'lang', text: t('resources.fold'), onclick: () => foldAll(false) }),
    h('button', { type: 'button', class: 'lang', text: t('resources.unfold'), onclick: () => foldAll(true) })),
  h('p', { class: 'grid-count resources-help', text: t('resources.help') }), body, empty);

  // Besoins : projets de servants + cases Class Score visées.
  Promise.all([loadMats(), loadBoards().catch(() => null)]).then(([data, cb]) => {
    const sum = sumCosts([projectTotals(ctx, data).sum, ...classScoreCosts(state.collection, cb?.boards)]);
    const have4 = () => state.collection.items?.embers4 || 0;
    const main = ['qp', 'embers', 'embers4', 'grails'].map((id) => ({ id, name: t(`project.${id}`), icon: MAIN_ICONS[id],
      n: id === 'embers' ? () => embersNeeded(sum.exp, have4()) : id === 'embers4' ? 0 : sum[id] }));
    // Sable d'étoiles & co. : déjà une ligne dans « autres objets », elle reçoit son besoin (pas de doublon).
    const others = otherItems().map((x) => ({ ...x, n: sum.items[x.id] || 0 }));
    const otherIds = new Set(others.map((x) => x.id));
    const needed = itemList(data, sum.items).filter((x) => !otherIds.has(x.id));
    const ids = new Set(needed.map((x) => x.id));
    const items = [...main, ...others, ...[...needed, ...commonItems(data).filter((x) => !ids.has(x.id))].sort((a, b) => a.order - b.order || a.id - b.id)];
    groups = RESOURCE_GROUPS.map((key) => {
      // Une saisie peut changer le besoin d'une autre ligne (braises 4★ → braises 5★) : on resynchronise le groupe.
      const rows = items.filter((x) => resourceGroup(x) === key).map((x) => stockRow(x, ctx, () => { for (const r of rows) r.sync(); syncCounts(); }));
      const count = h('span', { class: 'facet-count' });
      const el = h('details', { class: 'resource-group', open: prefs.folded?.[key] !== true },
        h('summary', {}, h('span', { text: t(`resources.group.${key}`) }), ' ', count), h('div', { class: 'stocks' }, rows));
      el.addEventListener('toggle', () => { prefs.folded = { ...prefs.folded, [key]: !el.open }; ctx.savePrefs(); });
      return { key, rows, count, el };
    }).filter((g) => g.rows.length);
    body.replaceChildren(...groups.map((g) => g.el));
    syncCounts();
    applyFilter();
  }, () => body.replaceChildren(h('p', { class: 'empty', text: t('project.error') })));
}
