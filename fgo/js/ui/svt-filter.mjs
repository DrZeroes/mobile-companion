// fgo/js/ui/svt-filter.mjs - « avec ces servants » : choix de servants pour filtrer les bannières et les lots de GSSR.
// Le choix est commun aux deux sous-onglets (prefs.banners.svts).
import { h, stars } from './dom.mjs';
import { svtChip } from './svt-chip.mjs';
import { matchesQuery } from '../catalog-view.mjs';
import { countServants } from '../banners.mjs';

const MAX_RESULTS = 24;

// lists : listes d'ids à venir (une par bannière ou par lot) ; onChange : redessiner la liste filtrée.
export function svtFilter(ctx, lists, onChange) {
  const { t, state } = ctx;
  const prefs = state.prefs.banners;
  const counts = countServants(lists);
  let query = '';
  const chosen = h('div', { class: 'banner-svts' });
  const results = h('div', { class: 'banner-svts' });
  const info = h('p', { class: 'banner-name' });
  const options = h('div', { class: 'gssr-tools' });
  const input = h('input', { type: 'search', placeholder: t('svtFilter.search'), 'aria-label': t('svtFilter.search'), oninput: (e) => { query = e.target.value; drawResults(); } });
  const change = (svts) => { prefs.svts = svts; ctx.savePrefs(); draw(); onChange(); };
  const chip = (id, picked) => {
    const el = svtChip(id, ctx, {
      badge: false, cls: picked ? 'is-picked' : '', attrs: { 'aria-pressed': String(picked) },
      onclick: () => { if (!picked) { query = ''; input.value = ''; } change(picked ? prefs.svts.filter((x) => x !== id) : [...prefs.svts, id]); },
    });
    el.append(h('span', { class: 'svt-ranks', text: [state.byId.get(id) ? t(`classGroup.${state.byId.get(id).classGroup}`) : null, t('svtFilter.count', { n: counts.get(id) || 0 })].filter(Boolean).join(' · ') }));
    if (picked) el.append(h('span', { class: 'svt-remove', 'aria-hidden': 'true', text: '✕' }));
    return el;
  };
  function drawResults() {
    const q = query.trim();
    const found = q ? state.servants.filter((s) => !prefs.svts.includes(String(s.id)) && matchesQuery(s, q, ['name', 'aliases'])) : [];
    const list = found.filter((s) => counts.has(String(s.id))).sort((a, b) => b.rarity - a.rarity || b.id - a.id);
    const absent = found.filter((s) => !counts.has(String(s.id))).sort((a, b) => b.rarity - a.rarity || b.id - a.id);
    results.replaceChildren(...list.slice(0, MAX_RESULTS).map((s) => chip(String(s.id), false)));
    info.hidden = !q || (list.length > 0 && !absent.length);
    info.textContent = found.length
      ? absent.length ? t('svtFilter.absent', { names: absent.slice(0, 6).map((s) => `${s.name} ${stars(s.rarity)}`).join(', ') + (absent.length > 6 ? '…' : '') }) : ''
      : t('svtFilter.unknown');
  }
  function draw() {
    const n = prefs.svts.length;
    chosen.hidden = !n;
    chosen.replaceChildren(...prefs.svts.map((id) => chip(id, true)));
    options.hidden = !n;
    options.replaceChildren(...[
      n > 1 ? h('label', { class: 'toggle' },
        h('input', { type: 'checkbox', checked: !!prefs.svtsAll, onchange: (e) => { prefs.svtsAll = e.target.checked; ctx.savePrefs(); onChange(); } }),
        h('span', { text: t('svtFilter.all') })) : null,
      h('button', { type: 'button', class: 'lang', text: t('svtFilter.clear'), onclick: () => change([]) }),
    ].filter(Boolean));
    drawResults();
  }
  draw();
  return h('section', { class: 'svt-filter' }, h('strong', { text: t('svtFilter.title') }), input, info, results, chosen, options);
}
