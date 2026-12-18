// fgo/js/ui/mystic-codes.mjs - onglet Uniformes (Mystic Codes) : possédés, niveau, tri par ordre de sortie.
import { h, selectEl, portrait, numberInput } from './dom.mjs';
import { setMysticCode, MC_MAX_LEVEL } from '../collection.mjs';
import { listMysticCodes, MC_SORTS } from '../mystic.mjs';

let data = null; // data/mystic-codes.json, chargé à la première ouverture
export function loadMysticCodes() {
  if (!data) data = fetch('data/mystic-codes.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => j?.mysticCodes || []);
  return data;
}

export function mcCard(m, ctx) {
  const { t } = ctx;
  const id = String(m.id);
  const own = ctx.state.collection.mysticCodes?.[id];
  const el = h('article', { class: `card ce mc${own ? ' is-owned' : ''}`, dataset: { id } });
  const refresh = () => el.replaceWith(mcCard(m, ctx));
  const actions = h('div', { class: 'card-actions' },
    h('button', {
      type: 'button', class: 'own', title: own ? t('card.remove') : t('card.add'), text: own ? '✓' : '+',
      onclick: () => {
        const c = ctx.state.collection;
        if (c.mysticCodes?.[id] && !window.confirm(t('mc.confirmRemove', { name: m.name }))) return;
        ctx.save(setMysticCode(c, id, c.mysticCodes?.[id] ? null : 1));
        refresh();
      },
    }));
  if (own) {
    actions.append(h('label', { class: 'ce-field', title: t('mc.level') }, h('span', { text: t('short.level') }),
      numberInput(own.level, { min: 1, max: MC_MAX_LEVEL, step: 1, label: t('mc.level') }, (v, input) => {
        if (!ctx.state.collection.mysticCodes?.[id]) { refresh(); return; }
        const next = setMysticCode(ctx.state.collection, id, v === '' ? 1 : v);
        ctx.save(next);
        input.value = next.mysticCodes[id].level;
      })));
  }
  const open = h('button', { type: 'button', class: 'ce-open', title: t('mc.open'), onclick: () => ctx.openMcDetail(m.id) },
    portrait(m.image, m.name, 'MC'),
    h('span', { class: 'name', text: m.name }),
    h('span', { class: 'meta', text: m.naAvailable ? `#${m.id}` : `#${m.id} · ${t('card.jpOnly')}` }));
  el.append(open, actions);
  return el;
}

export function render(root, ctx) {
  const { t } = ctx;
  const prefs = ctx.state.prefs.mc;
  const results = h('div', {}, h('p', { class: 'sub', text: t('banners.loading') }));
  const draw = (list) => {
    const shown = listMysticCodes(list, prefs, ctx.state.collection.mysticCodes);
    const owned = list.filter((m) => ctx.state.collection.mysticCodes?.[String(m.id)]).length;
    results.replaceChildren(h('p', { class: 'grid-count', text: t('mc.count', { n: shown.length, owned, total: list.length }) }));
    if (!shown.length) { results.append(h('p', { class: 'empty', text: list.length ? t('grid.empty') : t('mc.noData') })); return; }
    results.append(h('div', { class: 'grid' }, shown.map((m) => mcCard(m, ctx))));
  };
  const update = (key) => (v) => { prefs[key] = v; ctx.savePrefs(); loadMysticCodes().then(draw); };
  root.append(h('section', { class: 'controls' },
    selectEl(MC_SORTS.map((s) => ({ value: s, label: t(`mc.sort.${s}`) })), prefs.sort, (v) => update('sort')(v ?? 'new'), { 'aria-label': t('mc.sortLabel') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => update('status')(v ?? 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') })),
  h('p', { class: 'chip-legend', text: t('mc.hint') }),
  results);
  loadMysticCodes().then(draw);
}
