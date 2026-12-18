// fgo/js/ui/command-codes.mjs - onglet Command Codes : possédés (nombre d'exemplaires), tri, filtres.
import { h, selectEl, portrait, numberInput } from './dom.mjs';
import { setCommandCode, CC_MAX_COPIES } from '../collection.mjs';
import { listCommandCodes, CC_SORTS } from '../command-codes.mjs';

let data = null; // data/command-codes.json, chargé à la première ouverture
let onCount = () => {}; // met à jour « n / total possédés » de l'onglet ouvert
export function loadCommandCodes() {
  if (!data) data = fetch('data/command-codes.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => j?.commandCodes || []);
  return data;
}

export function ccCard(c, ctx) {
  const { t } = ctx;
  const id = String(c.id);
  const n = ctx.state.collection.commandCodes?.[id] || 0;
  const el = h('article', { class: `card ce cc${n ? ' is-owned' : ''}`, dataset: { id } });
  const refresh = () => el.replaceWith(ccCard(c, ctx));
  const actions = h('div', { class: 'card-actions' },
    h('button', {
      type: 'button', class: 'own', title: n ? t('card.remove') : t('card.add'), text: n ? '✓' : '+',
      onclick: () => {
        const col = ctx.state.collection;
        if (col.commandCodes?.[id] && !window.confirm(t('cc.confirmRemove', { name: c.name }))) return;
        ctx.save(setCommandCode(col, id, col.commandCodes?.[id] ? null : 1));
        refresh();
        onCount();
      },
    }));
  if (n) {
    actions.append(h('label', { class: 'ce-field', title: t('cc.copies') }, h('span', { text: '×' }),
      numberInput(n, { min: 0, max: CC_MAX_COPIES, step: 1, label: t('cc.copies') }, (v, input) => {
        const next = setCommandCode(ctx.state.collection, id, v === '' ? 0 : v);
        ctx.save(next);
        if (!next.commandCodes[id]) { refresh(); onCount(); } else input.value = next.commandCodes[id];
      })));
  }
  const open = h('button', { type: 'button', class: 'ce-open', title: t('cc.open'), onclick: () => ctx.openCcDetail(c.id) },
    portrait(c.image, c.name, 'CC'),
    h('span', { class: 'name', text: c.name }),
    h('span', { class: 'meta', text: [`${'★'.repeat(c.rarity)}`, `#${c.no}`, c.naAvailable ? null : t('card.jpOnly')].filter(Boolean).join(' · ') }));
  el.append(open, actions);
  return el;
}

export function render(root, ctx) {
  const { t } = ctx;
  const prefs = ctx.state.prefs.cc;
  const results = h('div', {}, h('p', { class: 'sub', text: t('banners.loading') }));
  const countEl = h('p', { class: 'grid-count' });
  const draw = (list) => {
    const owned = ctx.state.collection.commandCodes || {};
    const shown = listCommandCodes(list, prefs, owned);
    const setCount = () => {
      const nOwned = list.filter((c) => ctx.state.collection.commandCodes?.[String(c.id)]).length;
      countEl.textContent = t('cc.count', { n: shown.length, owned: nOwned, total: list.length });
    };
    onCount = setCount;
    setCount();
    results.replaceChildren(countEl);
    if (!shown.length) { results.append(h('p', { class: 'empty', text: list.length ? t('grid.empty') : t('cc.noData') })); return; }
    results.append(h('div', { class: 'grid' }, shown.map((c) => ccCard(c, ctx))));
  };
  const update = (key, dflt) => (v) => { prefs[key] = v ?? dflt; ctx.savePrefs(); loadCommandCodes().then(draw); };
  root.append(h('section', { class: 'controls' },
    selectEl(CC_SORTS.map((s) => ({ value: s, label: t(`cc.sort.${s}`) })), prefs.sort, update('sort', 'new'), { 'aria-label': t('cc.sortLabel') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })), prefs.status, update('status', 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: '', label: t('cc.anyRarity') }, ...['5', '4', '3', '2', '1'].map((r) => ({ value: r, label: `${r}★` }))], prefs.rarity || '', update('rarity', null), { 'aria-label': t('cc.rarity') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') })),
  h('p', { class: 'chip-legend', text: t('cc.hint') }),
  results);
  loadCommandCodes().then(draw);
}
