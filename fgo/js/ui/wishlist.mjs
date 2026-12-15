// fgo/js/ui/wishlist.mjs - onglet Wishlist : paliers, duels, ou liste (triée par palier) avec les notes.
import { h, portrait, selectEl } from './dom.mjs';
import { renderTiers } from './tiers.mjs';
import { renderDuel } from './duel.mjs';
import { rankedIds } from '../duel.mjs';
import { setWanted, setWantedPriority, setWantedNote, TIERS } from '../collection.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  const col = state.collection;
  const view = ['duel', 'list'].includes(prefs.view) ? prefs.view : 'tiers';
  root.append(h('section', { class: 'controls' }, h('div', { class: 'segmented', role: 'group' }, ['tiers', 'duel', 'list'].map((v) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(view === v), text: t(`wishlist.${v}`),
    onclick: () => { prefs.view = v; ctx.savePrefs(); ctx.rerender(); },
  }))), view === 'duel' ? null : h('label', { class: 'toggle' },
    h('input', {
      type: 'checkbox', checked: prefs.missingOnly,
      onchange: (e) => { prefs.missingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
    }),
    h('span', { text: t('wishlist.missingOnly') }))));

  if (view === 'tiers') { renderTiers(root, ctx); return; }
  if (view === 'duel') { renderDuel(root, ctx); return; }

  const place = new Map(rankedIds(col.wanted).map((id, i) => [id, i]));
  const items = Object.entries(col.wanted)
    .map(([id, w]) => ({ id, w, s: state.byId.get(id), owned: !!col.servants[id] }))
    .filter((x) => x.s && !(prefs.missingOnly && x.owned))
    .sort((a, b) => (place.get(a.id) ?? 9999) - (place.get(b.id) ?? 9999) || b.s.id - a.s.id);
  if (!items.length) { root.append(h('p', { class: 'empty', text: t('wishlist.empty') })); return; }

  root.append(h('div', { class: 'rows' }, items.map(({ id, w, s, owned }) => {
    const note = h('input', { type: 'text', class: 'note', value: w.note, placeholder: t('detail.note') });
    note.addEventListener('change', () => ctx.save(setWantedNote(ctx.state.collection, id, note.value)));
    return h('div', { class: 'row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
        portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { text: s.name })),
      h('span', { class: `badge${owned ? ' ok' : ''}`, text: owned ? t('wishlist.owned') : t('wishlist.missing') }),
      selectEl(TIERS.map((p) => ({ value: p, label: t(`priority.${p}`) })), w.priority,
        (v) => { ctx.save(setWantedPriority(ctx.state.collection, id, v)); ctx.rerender(); }, { 'aria-label': t('detail.priority') }),
      note,
      h('button', {
        type: 'button', class: 'lang danger', text: t('wishlist.remove'),
        onclick: () => { ctx.save(setWanted(ctx.state.collection, id, false)); ctx.rerender(); },
      }));
  })));
}
